# Kitchen drawer and hinge hardware: published installation numbers

Research date: 8 Dec 2026. Public maker sources only. Every number below is cited. "Not published" means I could not find it in a maker source I could read. "Computed" means simple arithmetic on published numbers. "Inferred" means I read it from drawing layout and the text did not say it outright.

Machine-readable version: `/private/tmp/claude-502/s/355697869714/scratchpad/research/kitchen-hardware.json`

## The short answer

- **Hettich and Häfele publish the cabinet-side holes in a usable form.** Both put the first runner hole **37 mm from the cabinet front edge**, and the second hole a **multiple of 32 mm** behind it (160, 192, 224, 256, 288, 352). So their runners fit a 37 mm + 32 mm grid along the depth of the side panel.
- **Blum's grid fit is partial, and its numbers are only in drawings.** Blum's catalogue keeps the hole positions in drawings, so I could not read most of them. Where Blum says something outright, the fit is partial. The TANDEMBOX antaro note reads: "Line drilling only with 578.4501M (30 kg)". MERIVOBOX 70 kg has extra holes 14 mm off the grid. Blum's own 2004 US boring pattern needs an extra centre row for TANDEMBOX, and puts the bottom drawer hole "out of system".
- **Tyrox publishes almost nothing technical.** No drawings, holes or sizes are online. Tyrox is HomeLane's own brand: the trademark is held by Homevista Decor and Furnishings. The vendor drawings should come from inside the company.
- **Ebco and Spitze publish no drawer-system data online** that I could find.
- **Depth is the same rule everywhere:** minimum inside cabinet depth = **nominal length (NL) + 3 mm** (Hettich, Häfele, Blum). Hettich's Atira tables are a little larger (NL + 15 to + 24, by variant).

## Hettich

### InnoTech Atira on Quadro V6 / V6+ / 25 runners

Sources: Hettich installation sheet MTA 9 308 359 01 (Quadro for InnoTech / Atira) [1], Atira installation sheet MTA 9 218 420 02 [2], Hettich shop [3][4], Hettich tender texts [5].

| NL (mm) | Quadro V6 b1 | Holes from front (37 + b1, computed) | V6+ b1 | Min depth X (two published columns) |
|---|---|---|---|---|
| 260 | 160 | 37, 197 | n/a | 279 / 288 |
| 300 | 160 | 37, 197 | 160 | 315 / 324 |
| 350 | 160 | 37, 197 | 192 | 365 / 374 |
| 420 | 224 | 37, 261 | 224 | 435 / 444 |
| 470 | 256 | 37, 293 | 256 | 485 / 494 |
| 520 | 256 | 37, 293 | 256 | 535 / 544 |
| 620 | n/a | n/a | 352 (+ b2 64) | 635 / 644 |

**Confirmed**
- First hole is 37 mm from the cabinet body front edge. The b1 spacings are published.
- Screws: ø6.3 x 14 (system/euro screw) or ø4 x 16 (chipboard).
- Bottom width = LB − 2×EB − 51.5. Rear panel width = LB − 2×EB − 63. LB is the clear inside width.
- EB (installed width) depends on cabinet side thickness: **12.5 for 16 mm sides**, 10.5 for 18 mm, 9.5 for 19 mm.
  - For 16 mm sides this gives bottom = LB − 76.5 and rear = LB − 88 (computed).
- Bottom length = NL − 3 with a steel or aluminium rear panel, NL + 10 with a wooden rear panel. Trimmed drawer depth = NL − 7.7.
- Heights 70, 144 and 176 mm. Their height space requirement is 108, 189 and 221/223 mm [5].
- Loads 30 and 50 kg (10 kg with Push to open on short lengths), to EN 15338 Level 3.
- Gaps on the runner sheet: 1.5 mm (Silent System), 4 mm (Push to open), 2.5 to 5 mm (Push to open Silent).

**Not published in readable form**
- The runner hole height. The drawing shows "9", "≥ 36" and "≥ 39" but the text does not say what they measure.
- Which of the two X depth columns applies to which variant.
- Which front heights suit each drawer height.
- The front adjustment axes. The sheet shows ±2 and ±1.5 mm.

### AvanTech YOU on Actro YOU / Quadro YOU, and Actro 5D for wooden drawers

Source: Hettich AvanTech YOU catalogue 2020 [6] and the Actro 5D folder 2023 [7].

| NL | b1 | Holes from front (computed) | Actro YOU XL b2 |
|---|---|---|---|
| 270, 300 | 160 | 37, 197 | n/a |
| 350, 400 | 224 | 37, 261 | n/a |
| 450 | 256 | 37, 293 | 288 |
| 500 to 600 | 256 | 37, 293 | 320 |
| 650 | 256 | 37, 293 | 416 |

**Confirmed**
- Minimum inside depth LT = NL + 3.
- Bottom width = LB − 24. Rear panel width = LB − 24. Bottom length = NL − 26 for H77, NL − 21 for the other heights.
- Heights 77, 101, 139, 187 and 251 mm.
- Loads: Actro YOU 10, 40 and 70 kg; Quadro YOU 10 and 30 kg.
- Push to open Silent gap 3 to 4 mm.
- **Actro 5D uses the same cabinet drill holes and the same drawer dimensions as AvanTech YOU.** Actro 5D comes in NL 250 to 750 and loads of 10, 40 and 70 kg. Its adjustment ranges are height +3, side ±1.5, depth ±2, tilt +4 and radial ±1.5 mm.

**Not published in readable form**
- Runner hole height (the drawing shows 19 and 9 without labels).
- A wooden-box width deduction specific to Actro 5D.

### Hettich hinge: Sensys 8645i with cross mounting plate [8][9][10]

- **Cup:** 35 mm diameter, 12.8 mm deep. Cup screw patterns TH 52 × 5.5, TB 45 × 9.5 and TS 48 × 6.
- **Cup distance C:** 3 to 7 mm. This comes from Hettich overlay tables, seen in a search summary.
- **Doors and opening:** door thickness 15 to 24 mm; opening 110°.
- **Adjustment:** overlay ±2 mm, depth +3/−2 mm.
- **Mounting plate:** cross plate with **hole line 37 mm and hole spacing 32 mm**. It takes ø5 × 8 holes for euro screws, comes in distances 0, 1.5, 3 and 5 mm, and has ±2 mm height adjustment.
- **Hinge count:** Hettich links a "number of hinges per door" PDF that I did not read.

## Häfele (UK catalogue 2023, single-page PDFs)

### Matrix Box P (35/50 kg) [11-16]

- **Holes:** first hole **37 mm** from the front. Rear spacings printed are 160, 224, 256 and 288 mm, for groups NL 270 / 300-400 / 450-550 / 450-650. The group-to-spacing mapping is inferred from the drawing layout.
- **Grid:** Häfele states that "the bottom drill holes in the 50 kg runner correspond to the series drilled holes". The 35 kg runner has one screw hole in height.
- **Minimum inside depth:** NL + 3. An internal drawer with VIS needs NL + 12.
- **Widths:** base width = ICW − 62, base depth = NL − 3, rear width = ICW − 62. That is 31 mm per side.
  - Example: a 600 cabinet with 18 mm sides gives a minimum internal drawer width of 502.
- **Drawer sides:** 60 and 92 mm high. NL 270-500 at 35 kg, 450-650 at 50 kg.
- Push-to-open is not available on every length.
- Front gap 1 mm is noted where the front is screwed on.

### Matrix Box Single (20 kg) [17]

- Häfele says it is "for screw fixing to side panel into 32 mm series drilled holes".
- Its ruler shows 0, 32, 128, 160, 192, 224 ... 416.
- Bottom width = ICW − 31.
- Sides 86, 118 and 150 mm high. NL 270 to 500. Height adjustment ±2 mm.

### India range: MatrixBox Slim, MatrixBox Premium, Matrix Runner UM

- Häfele India's flipbooks returned 403, so I could not read them.
- A search summary gives MatrixBox Slim heights H1 88, H2 172 and H3 238 mm, a 40 kg load, and NL 350 to 550. **This is unverified.**
- "Moovit" was folded into Matrix, according to Häfele Australia. I found nothing for "Alto".

### Häfele hinges: Metalla 540 and 310 [18-21]

- Cup 35 mm, cup screw pattern 45/9.5, distance to cup E 3 to 7 mm.
- Door thickness 14 to 25 mm on the 540 and 14 to 22/24 mm on the 310.
- 110° (the 310 also comes in 155° zero-protrusion).
- Adjustment on the 540: side ±3, height ±2 (at the plate), depth ±2.
- **Plate 37/32 pattern:** not legible on the Metalla pages. The Grass plate on Häfele's Tiomos page shows 37 / 32 / 32.

## Tyrox (HomeLane's brand) [22-25]

| Item | Published | Not published |
|---|---|---|
| Drawers | 35 kg, 500 mm depth, 50k cycles, 120 h salt spray, 10-yr warranty | Lengths, heights, holes, deductions; "Slimbox" not named |
| Telescopic | Soft close, 3 ball-bearing strips, 50k cycles | Lengths, load, width, holes |
| Hinge | 105°, soft close, 7 kg per hinge | Cup, boring distance, plate pattern |

No price band is published.

## Blum (reference)

| System | Confirmed | Not readable / not found |
|---|---|---|
| TANDEMBOX antaro [26-32] | NL 270-550 (30 kg), 450-650 (65 kg); LT = NL + 3; LW − 75 and LW − 87 cuts printed; base length NL − 24 (chipboard back) / NL − 22 (steel back); heights N 69, M 84, C 171, D 203; screws ø4 × 15 or ø6 × 14.5 system screw; front gap 2.5 mm; "Line drilling only with 578.4501M (30 kg)" | Hole positions (drawing only); exact LW mapping |
| LEGRABOX [33-35] | 40 kg NL 270-600, 70 kg NL 450-650; LT = NL + 3; steel back: base NL − 21 × LW − 35, back LW − 31; heights M 90.5, C 177, F 241 | Hole positions; N/K heights in mm; chipboard-back mapping |
| MERIVOBOX [36-38] | 40/70 kg, NL 270-600, side M 91; drawing numbers: 40 kg 37 then 160/192/224/256; 70 kg 37 then 224/238/256/352/366/384 | Which number belongs to which NL |
| MOVENTO / TANDEM [39] | 40 kg 250-600, 60 kg 700-750, 70 kg 450-650 | Hole drawing; wooden-box deduction (a snippet showing "SKW = LW − 42" was not defined, so not used) |
| Blum Inc universal boring pattern, 2004, US [32] | Front row 37 mm, ø5, 32 mm c/c; extra "centre row of holes req'd for TANDEMBOX" 224 mm behind the front row (computed: 261 mm from the front); TANDEMBOX bottom drawer at 58.5 mm from the cabinet bottom is "out of system" (system holes at 46.5 and 78.5) | Metric current equivalent |
| CLIP top BLUMOTION hinge [40-42] | Cup 35 mm, boring depth 13 mm; cruciform plate family "37/32"; 2 hinges for doors of 4-6 kg, 3 for 6-12 kg (up to 600 wide), +1 hinge for widths up to 650 | Boring distance 3-7 mm and 45 mm cup pattern come only from a secondary spec sheet |

## Standard widths (Indian companies and EN 1116)

**Sleek (Asian Paints) master catalogue [43]**
- Base units are **560 mm deep, 700 or 720 mm high**, the same box as ours.
- Basket and pull-out widths 450, 500 and 600. Narrow pull-outs 170, 250 and 300. Corners 900 × 900 and 1100.
- Drawers are Grass Nova Pro, 40 and 70 kg, NL 350 to 600.
- Hinge rule: 3 hinges when the shutter is wider than 450 and 700/720 high.

**Other companies**
- **DesignCafe blog:** body height 870 and depth 600. It advises standard widths but names no drawer widths.
- **Livspace magazine:** cabinet widths 40 to 90 cm.
- **HomeLane and Godrej Interio:** no public drawer-width standard found.
- **Godrej drawer systems:** Super Slim Ergo comes in NL 300 to 600 (50 mm steps), heights 101, 148 and 180, 35 kg, cabinets up to 800 wide. This is from a search summary.

**Maker planning widths**
- Hettich's AvanTech YOU recommendation tables use nominal widths 275, 300, 350, 400, 450, 500, 550, 600, 700, 800, 900, 1000, 1100 and 1200.
- Blum TANDEMBOX suits cabinet widths 275 to 1200.

**EN 1116:2018**
- The standard is paywalled. Its scope is confirmed: co-ordinating sizes for units, worktops, fronts and appliances.
- I could not confirm its width series or heights from open sources.

**Conclusion on widths:** the common Indian set (450 / 500 / 600 / 900, plus 300 and 800) is widely repeated. Only Sleek publishes it as a catalogue standard.

## Which makers fit one 32 mm grid

Read "fit" as: the cabinet-member holes along the depth of the side sit at 37 mm + n × 32 mm from the front edge.

| Maker / system | Fits 37 + 32 n along the depth? | Evidence |
|---|---|---|
| Hettich Atira (Quadro V6 / V6+ / 25) | **Yes** | 37 mm first hole; b1 160/192/224/256/352, b2 64, all multiples of 32 [1] |
| Hettich AvanTech YOU / Actro YOU / Quadro YOU / Actro 5D | **Yes** | 37 mm; b1 160/224/256; b2 288/320/416; same holes across the platform [6][7] |
| Häfele Matrix Box P | **Yes** (50 kg runner stated; 35 kg runner has one hole in height) | 37 mm; 160/224/256/288; "correspond to the series drilled holes" [12] |
| Häfele Matrix Box Single | **Yes** (stated) | "32 mm series drilled holes" [17] |
| Blum TANDEMBOX antaro | **Partly** | Line drilling only with the 30 kg 578.4501M profile; US pattern needs an extra centre row and an off-system bottom-drawer hole [28][32] |
| Blum MERIVOBOX | **Partly** (40 kg yes, inferred; 70 kg has off-grid stability holes) | Drawing numbers [36] |
| Blum LEGRABOX, MOVENTO | **Unknown** | Drawings not readable |
| Tyrox, Ebco, Spitze | **Unknown, not published** | n/a |
| Hinge plates: Hettich, Blum | **Yes** | 37 mm hole line, 32 mm spacing [9][42] |

**Two cautions for the rule engine**

1. **Depth versus height.** A 32 mm match along the depth is what the makers publish. Whether the runner's screw height also lands on a vertical 32 mm row depends on the drawer-front heights we choose.
   - Blum's 2004 pattern plans front heights (157 / 285 / 317) so that runners sit on system holes, with the one TANDEMBOX exception.
   - None of the makers published a metric runner hole height I could read. The engine should compute the height from each maker's drawing once we have it, not assume it.
2. **Nominal lengths for our box (inferred).** The inside depth depends on how the 6 mm back is fitted.
   - If it sits in a groove about 10 to 20 mm from the rear, the inside depth is roughly 540 to 550.
   - That allows NL 500 on Hettich YOU, Häfele and Blum (they need 503), and NL 520 on Atira (it needs 535).
   - NL 550 needs at least 553, which a 560 box with a rebated or grooved back may not give. This is inferred; check it against our actual back detail.

## Sources

1. Hettich MTA 9 308 359 01, Quadro for InnoTech / Atira: https://ihnlver43yzmlyywutd270y.blob.core.windows.net/medias/addon/montage/MTA_930835901_IT_IA_Quadro_GN_Verpackung.pdf
2. Hettich MTA 9 218 420 02, InnoTech Atira H70-176: https://ihnlver43yzmlyywutd270y.blob.core.windows.net/medias/addon/montage/MTA_921842002_IA_gesamt.pdf
3. Hettich shop, Quadro V6 NL 470 EB 12.5: https://shop.hettich.com/tm_EN/Drawer-systems/InnoTech-Atira-drawer-system/Quadro-drawer-runners-for-InnoTech-Atira/Quadro-V6/Drawer-runner-Quadro-V6-for-Push-to-open-Silent%2C-NL-470-mm%2C-EB-12-5-%28cabinet-body-side-thickness-16-mm%29%2C-left-and-right/p/9243730
4. Hettich shop, Atira rear panel (formulas): https://shop.hettich.com/hk_EN/Drawer-systems/InnoTech-Atira-drawer-system/InnoTech-Atira-rear-panel-options/Aluminium-rear-panel-InnoTech-Atira,-L-2000-mm-70-mm,-silver/p/77913
5. Hettich Atira tender texts: https://www.hettich.com/fileadmin/Media_Center/Planning/InnoTech_Atira_20190123_tr_6.pdf (also _tr_10, _tr_22, _tr_47)
6. Hettich AvanTech YOU catalogue 2020 (reseller-hosted copy of Hettich's PDF): https://www.wurthmachinery.com/skin/common_files/files/specs/Hettich_AvanTech_YOU_2020_Catalog.pdf
7. Hettich Actro 5D folder 2023: https://hettich.com/fileadmin/Media_Center/Catalogue/Actro5D_Argfolder_update2023_EN.pdf
8. Hettich shop, Sensys 8645i: https://shop.hettich.com/tj_EN/Hinges/Concealed-hinges/Sensys-fast-assembly-concealed-hinges/Hinges/Sensys-110%C2%B0-hinge-with-integrated-silent-system-%28Sensys-8645i%29%2C-nickel-plated%2C-inset%2C-Opening-angle-110%C2%B0%2C-TB-drilling-pattern-45-x-9-5-mm%2C-for-screwing-on-%28-%29/p/9071225
9. Hettich shop, cross mounting plate 37 × 32: https://shop.hettich.com/pl_EN/Hinges/Concealed-hinges/Intermat-fast-assembly-concealed-hinges/Mounting-plates/Mounting-plates-for-Sensys-and-Intermat/Cross-mounting-plate-with-Direct-height-adjustment%2C-nickel-plated%2C-Hole-line-37-x-32-mm%2C-with-euro-screws-%28for-drilling-%C3%B85-x-8-mm%29%2C-distance-5-0-mm/p/9075063
10. Hettich Australia, Sensys/Intermat (secondary, for C 3 to 7): https://issuu.com/hettich_australia/docs/sensys_and_intermat_hinge_systems
11-16. Häfele UK catalogue 2023, Matrix Box P: https://files.hafele.co.uk/CatalogFiles/www/23T10-16.pdf, -17, -18, -19, -20, -22
17. Häfele UK, Matrix Box Single: https://files.hafele.co.uk/CatalogFiles/www/23T10-170.pdf
18-21. Häfele UK hinges: https://files.hafele.co.uk/CatalogFiles/www/23T9-15A.pdf, 23T9-20.pdf, 23T9-24B.pdf, 23T9-56.pdf
22. https://www.tyrox.in/ 23. https://www.tyrox.in/products/drawers/ 24. https://www.tyrox.in/products/telescopic/ 25. https://www.tyrox.in/products/hinge/ (trademark: https://trademarking.in/details/Tyrox-4615849.html)
26. Blum 2022 catalogue p309: https://publications.blum.com/2022/catalogue/en/309/
27. p335: https://publications.blum.com/2022/catalogue/en/335/
28. p346 (TANDEMBOX fixing positions): https://publications.blum.com/2022/catalogue/en/346/
29. Blum 2024 p313: https://publications.blum.com/2024/catalogue/en/313/ and p291: https://publications.blum.com/2024/catalogue/en/291/
30. Blum TANDEMBOX programme: https://www.blum.com/au/en/products/boxsystems/tandembox/programme/
31. Blum TANDEMBOX assembly: https://www.blum.com/in/en/products/boxsystems/tandembox/assembly/
32. Blum Inc Universal Boring Pattern, 2004 (hosted by WoodWeb): https://woodweb.com/knowledge_base_images/ms/Process32_041204.pdf
33. Blum 2022 p238 (LEGRABOX steel back): https://publications.blum.com/2022/catalogue/en/238/
34. Blum LEGRABOX programme: https://www.blum.com/in/en/products/boxsystems/legrabox/programme/
35. Blum 2022 p207 (profile lengths, search summary): https://publications.blum.com/2022/catalogue/ko/207/
36. Blum 2022 p295 (MERIVOBOX fixing positions): https://publications.blum.com/2022/catalogue/en/295/
37. p264: https://publications.blum.com/2022/catalogue/en/264/ 38. p261: https://publications.blum.com/2022/catalogue/en/261/
39. Blum MOVENTO programme: https://www.blum.com/sg/en/products/runnersystems/movento/programme/
40. Blum CLIP top BLUMOTION assembly: https://blum.com/us/en/products/hingesystems/clip-top-blumotion/assembly
41. Blum number of hinges: https://ea.blum.com/en/number-of-hinges/
42. Blum 2022 p148, mounting plates (search summary): https://publications.blum.com/2022/catalogue/en/148/
43. Sleek Kitchen Master Catalogue: https://www.asianpaints.com/content/dam/sleek-final/catalogues4/Kitchen%20Master%20Catalog.pdf
44. DesignCafe: https://www.designcafe.com/blog/modular-kitchen-interiors/choosing-kitchen-base-cabinets/
45. Livspace: https://www.livspace.com/in/magazine/kitchen-standard-kitchen-dimensions
46. EN 1116 (BSI): https://knowledge.bsigroup.com/products/furniture-kitchen-furniture-coordinating-sizes-for-kitchen-furniture-and-kitchen-appliances
