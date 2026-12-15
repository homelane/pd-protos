# Loop WI: Wardrobe internals

*SKU Creator V3. Written by `node src/loop.mjs WI` on 2026-12-11; rules WI.2026-12-11.4. The configuration-by-configuration record is in `.data/loops/WI.json`.*

**Passes: 42,864 of 42,864 configurations hold every must; 57 side panels at 1712 mm, 57 side panels at 2000 mm, 60 side panels at 2128 mm.**

Box: Inside a wardrobe box (loop W2). Built for 1343 catalogue entries (layout and opening); each at every maker, height and width it is made at.

## Checks

| Check | | Pass | Fail | First failures |
|---|---|---:|---:|---|
| WI.fit | must | 42,864 | 0 |  |
| WI.bay | must | 42,864 | 0 |  |
| WI.clear | must | 42,864 | 0 |  |
| WI.hang | must | 42,864 | 0 |  |
| WI.drawers | must | 42,864 | 0 |  |
| WI.column | must | 42,864 | 0 |  |
| WI.lift | must | 42,864 | 0 |  |
| WI.pullout | must | 42,864 | 0 |  |
| WI.safe | must | 42,864 | 0 |  |
| WI.lock | must | 42,864 | 0 |  |
| WI.purpose | must | 42,864 | 0 |  |
| WI.shelves | should | 42,864 | 0 |  |
| WI.data | should | 0 | 42,864 | S Handle hettich H1712 W300 hinged L purpose everyday: the top shelf about 350 under the top (300 to 450); the rail 50 under its shelf, its brackets 2 screws 32 apart; a shirt's 900, a coat's 1,400 and a child's 600 drop; a hanger's 500 inside; the rail at most 1,850 over the floor (a child's 1,200); shelves at least 250 apart, set back 20; a hinge plate's body 50 tall and 13 off the side; internal drawers 180 high on a 192 pitch (deep ones 276 on 288), set back 30, on 18 mm packers; a bay at least 250 inside; a divider from 800 wide, each bay then at least 300 inside; half hanging and half shelves: the hanging column at least 450, the shelf column at least 300 (40% of the bay); the split's shares (half 50%, top heavier 62%, bottom heavier 40% of the bay to the top half); the purposes' briefs (what each must hold and how much); S Handle hettich H1712 W300 hinged L purpose his-hers: the top shelf about 350 under the top (300 to 450); the rail 50 under its shelf, its brackets 2 screws 32 apart; a shirt's 900, a coat's 1,400 and a child's 600 drop; a hanger's 500 inside; the rail at most 1,850 over the floor (a child's 1,200); shelves at least 250 apart, set back 20; a hinge plate's body 50 tall and 13 off the side; internal drawers 180 high on a 192 pitch (deep ones 276 on 288), set back 30, on 18 mm packers; a bay at least 250 inside; a divider from 800 wide, each bay then at least 300 inside; half hanging and half shelves: the hanging column at least 450, the shelf column at least 300 (40% of the bay); the split's shares (half 50%, top heavier 62%, bottom heavier 40% of the bay to the top half); the purposes' briefs (what each must hold and how much) |

## Coverage of the modules mapped to this box

| | Modules | HomeLane | DesignCafe | Homes | Pieces |
|---|---:|---:|---:|---:|---:|
| covered | 0 | 0 | 0 | … | … |
| covered with a difference | 26 | 20 | 6 | … | … |
| not covered | 59 | 44 | 15 | … | … |

- Not covered: INSW-2DR Inset Sliding Wardrobe - 2 Door (its box is not W2's: a sliding wardrobe: loop W3)
- Not covered: INSW-3DR Inset Sliding Wardrobe - 3 Door (its box is not W2's: a sliding wardrobe: loop W3)
- Not covered: FTC-S4-7FT FTC SHELL 4 - 7FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: FTC-S4-8FT FTC SHELL 4 - 8FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: FTC-S1-7FT FTC SHELL 1 - 7FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: FTC-S1-8FT FTC SHELL 1 - 8FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: FTC-S2-7FT FTC SHELL 2 - 7FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: FTC-S2-8FT FTC SHELL 2 - 8FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: FTC-S5-7FT FTC SHELL 5 - 7FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: FTC-S5-8FT FTC SHELL 5 - 8FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: DW-INSW-2DR-v1 Doowup-Inset Sliding Wardrobe-2 Door-Version1 (its box is not W2's: a sliding wardrobe: loop W3)
- Not covered: DW-Flex-AS1-7FT Doowup-Flex-Armadio SHELL 1 - 7FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: DW-Flex-AS4-7FT Doowup-Flex-Armadio SHELL 4 - 7FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: DW-Flex-AS5-7FT Doowup-Flex-Armadio SHELL 5 - 7FT (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: VS-FTC-S1 VERSA FTC SHELL 1 (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: VS-FTC-CS1 Versa FTC Composite Shell 1 (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: FINSW-2DR Fusion Inset Sliding Wardrobe - 2 Door (its box is not W2's: a sliding wardrobe: loop W3)
- Not covered: HW2SED-2S-S Hinged Wardrobe 2 Split Drawer 2 Shutter (its box is not W2's: a split drawer, open-with-shutter or end module: a later pass)
- Not covered: HWD2ED-1S-S Hinged Wardrobe Dresser 1 Shutter (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HWDBS2ED-1S-S Hinged Wardrobe Dresser 1 Shutter between cabinets (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HWDLS2ED-1S-S Hinged Wardrobe Dresser 1 Shutter with cabinet on Left side (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HWDRS2ED-1S-S Hinged Wardrobe Dresser 1 Shutter with cabinet on Right side (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HW-T-4WS-S Hinged Wardrobe Tall 4 Wooden Shutter (its box is not W2's: three or four shutters on one box: a later pass)
- Not covered: HWD2ED-1S-450D-S Hinged Wardrobe Dresser 1 Shutter-450D (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HWDBS2ED-1S-450D-S Hinged Wardrobe Dresser 1 Shutter between cabinets-450D (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: VS3-HW1FV-2S-S Versa Shell 3 Hinged Wardrobe 1 Full Vertical 2 Shutter (its box is not W2's: a split drawer, open-with-shutter or end module: a later pass)
- Not covered: HWDLS2ED-1S-450D-S Hinged Wardrobe Dresser 1 Shutter with cabinet on Left side-450D (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: VS1-HW-1S-S Versa Shell 1 Hinged Wardrobe 1 Shutter (its box is not W2's: a split drawer, open-with-shutter or end module: a later pass)
- Not covered: HWD2ED-1S-500D-S Hinged Wardrobe Dresser 1 Shutter-500D (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: VS2-HW-2S-S Versa Shell 2 Hinged Wardrobe 2 Shutter (its box is not W2's: a split drawer, open-with-shutter or end module: a later pass)
- Not covered: HWDBS2ED-1S-500D-S Hinged Wardrobe Dresser 1 Shutter between cabinets-500D (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HWDBS-1S-S Hinged Wardrobe Dresser Base shutter + 1 Shutter Mirror unit (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HWF&S-1S-S Hinged Wardrobe Frame and Shutter - 1 Shutter (its box is not W2's: a frame and shutter (no box): its own pass)
- Not covered: DW-HW-3S-Left-S Doowup-Hinged Wardrobe 3 Shutter - Left (its box is not W2's: three or four shutters on one box: a later pass)
- Not covered: DW-HW-3S-Right-S Doowup-Hinged Wardrobe 3 Shutter- Right (its box is not W2's: three or four shutters on one box: a later pass)
- Not covered: HWF&S-2S-S Hinged Wardrobe Frame And Shutter - 2 Shutter (its box is not W2's: a frame and shutter (no box): its own pass)
- Not covered: HWFS-SM-2S-S Semi Modular Hinge Wardrobe Frame And Shutter Semi Modular 2 Shutter (its box is not W2's: a frame and shutter (no box): its own pass)
- Not covered: DW-HWD2ED1OP-1S-S Doowup Hinged Wardrobe Dresser 2 External Drawer With Open Cabinet-1 Shutter (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: DW-HWF&S-1S-S Doowup-Hinged Wardrobe Frame and Shutter - 1 Shutter (its box is not W2's: a frame and shutter (no box): its own pass)
- Not covered: DW-HWF&S-2S-S Doowup-Hinged Wardrobe Frame And Shutter - 2 Shutter (its box is not W2's: a frame and shutter (no box): its own pass)
- Not covered: FHW-3S-Left-S Fusion Hinged Wardrobe 3 shutter - Left (its box is not W2's: three or four shutters on one box: a later pass)
- Not covered: FHW-3S-Right-S Fusion Hinged Wardrobe 3 shutter - Right (its box is not W2's: three or four shutters on one box: a later pass)
- Not covered: HWD2ED-1S-S-DC Hinged Wardrobe Dresser 1 Shutter (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HWF&S-1S-S-DC Hinged Wardrobe Frame and Shutter - 1 Shutter (its box is not W2's: a frame and shutter (no box): its own pass)
- Not covered: HWF&S-2S-S-DC Hinged Wardrobe Frame And Shutter - 2 Shutter (its box is not W2's: a frame and shutter (no box): its own pass)
- Not covered: HW-3S-Right-S-DC Hinged Wardrobe 3 shutter - Right (its box is not W2's: three or four shutters on one box: a later pass)
- Not covered: HW1SE-DC Hinged Wardrobe 1 Shutter End Module (its box is not W2's: a split drawer, open-with-shutter or end module: a later pass)
- Not covered: HW4S-DC Hinged Wardrobe 4 Shutter Module (its box is not W2's: three or four shutters on one box: a later pass)
- Not covered: HWMP-Left-DC Hinged Wardrobe Mirror Pullout Left (its box is not W2's: a mirror pull-out: a later pass)
- Not covered: HWMP-Right-DC Hinged Wardrobe Mirror Pullout Right (its box is not W2's: a mirror pull-out: a later pass)
- Not covered: OLSW-2DR-LSE-DC Overlay Sliding Wardrobe - 2 Shutter - Left side extended (its box is not W2's: a sliding wardrobe: loop W3)
- Not covered: OLSW-3DR-DC Overlay Sliding Wardrobe - 3 Shutter (its box is not W2's: a sliding wardrobe: loop W3)
- Not covered: F2C-CS1-DC Floor To Ceiling Composite Shell 1-DC (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: F2C-CS2-DC Floor To Ceiling Composite Shell 2-DC (its box is not W2's: a floor-to-ceiling shell: its own pass)
- Not covered: ISL2D-DC Inset Sliding 2 Door Wardrobe (its box is not W2's: a sliding wardrobe: loop W3)
- Not covered: DW-HWD2ED1OP-1S-S-v1 Doowup Hinged Wardrobe Dresser 2 External Drawer With Open Cabinet-1 Shutter (its box is not W2's: a wardrobe dresser (a mirror and a dresser over drawers): its own pass)
- Not covered: HW-1SOP-DC Hinged Wardrobe Without 1 Shutter With Open Module-DC (its box is not W2's: a split drawer, open-with-shutter or end module: a later pass)
- Not covered: HW-2SOP-DC Hinged Wardrobe Without 2 Shutter With Open Module-DC (its box is not W2's: a split drawer, open-with-shutter or end module: a later pass)
- Not covered: FHW-4S-S Fusion Hinged Wardrobe 4 shutter (its box is not W2's: three or four shutters on one box: a later pass)

## Regression

Nothing repeats: no configuration or module is already live elsewhere; K1 still passes 20090 of 20090, K2 still passes 13860 of 13860, K3 still passes 17061 of 17061, K4 still passes 3532 of 3532, K5 still passes 11523 of 11523, K6 still passes 1644 of 1644, K7 still passes 2880 of 2880, K8 still passes 1782 of 1782, K9 still passes 810 of 810, K10 still passes 1512 of 1512, K11 still passes 768 of 768, K12 still passes 2844 of 2844, K13 still passes 192 of 192, W1 still passes 15960 of 15960, W2 still passes 1890 of 1890, W3 still passes 648 of 648, W4 still passes 10548 of 10548, FX still passes 38264 of 38264.
