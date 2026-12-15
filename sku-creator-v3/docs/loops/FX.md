# Loop FX: Front types on every unit

*SKU Creator V3. Written by `node src/loop.mjs FX` on 2026-12-11; rules FX.2026-12-11.2. The configuration-by-configuration record is in `.data/loops/FX.json`.*

**Passes: 38,264 of 38,264 configurations hold every must; 7 side panels at 208 mm, 4 side panels at 304 mm, 4 side panels at 336 mm, 4 side panels at 368 mm, 58 side panels at 400 mm, 6 side panels at 432 mm, 6 side panels at 464 mm, 296 side panels at 550 mm, 108 side panels at 592 mm, 343 side panels at 610 mm, 6 side panels at 624 mm, 392 side panels at 650 mm, 6 side panels at 688 mm, 412 side panels at 700 mm, 55 side panels at 720 mm, 398 side panels at 750 mm, 120 side panels at 784 mm, 100 side panels at 816 mm, 54 side panels at 912 mm, 20 side panels at 1296 mm, 34 side panels at 1936 mm, 39 side panels at 2032 mm.**

Box: The fronts of every kitchen unit (K1 to K12) and the storage unit (W4); the wardrobes and lofts are WF. Built for 960 catalogue entries (layout and opening); each at every maker, height and width it is made at.

## Checks

| Check | | Pass | Fail | First failures |
|---|---|---:|---:|---|
| K1.height.grid | must | 37,278 | 0 |  |
| K1.height.counter | should | 9,690 | 12,559 | S Handle hettich H550 W300 0 shelves: counter at 670 mm on 100 mm legs (670 to 720 across the legs' adjustment); S Handle hettich H550 W300 0 shelves: counter at 670 mm on 100 mm legs (670 to 720 across the legs' adjustment) |
| K1.width.rule | must | 37,278 | 0 |  |
| K1.fronts.fit | must | 37,278 | 0 |  |
| K1.joints.grid | must | 37,278 | 0 |  |
| K1.drawers.fit | must | 37,278 | 0 |  |
| K1.drawers.shift | should | 27,207 | 10,071 | [D/D]e Handle hettich H550 W400: largest runner move 21 mm; [D/D]e Handle hettich H550 W400: largest runner move 21 mm |
| K1.runner.depth | must | 37,278 | 0 |  |
| K1.runner.grid | must | 37,278 | 0 |  |
| K1.drawerbox.width | must | 37,278 | 0 |  |
| K1.side.specific | must | 37,278 | 0 |  |
| K1.shelves | must | 37,278 | 0 |  |
| K1.partition | must | 37,278 | 0 |  |
| K1.holes.clash | must | 37,278 | 0 |  |
| K1.shelf.open | must | 37,278 | 0 |  |
| K1.maker.data | should | 36,192 | 1,086 | [D/D/D]g Handle tyrox H550 W450 fit-out cutlery/basket:cupsaucer/basket:plain: Tyrox: assumed until its drawings come: runner screw holes (37 and 293 mm from the front); inside depth needed (503 mm); drawer box width (inside width less 62 mm); drawer side heights (86, 118 mm); the runner's height on the side panel; [D/D/D]g Handle tyrox H550 W450 fit-out cutlery/basket:cupsaucer/basket:plain: Tyrox: assumed until its drawings come: runner screw holes (37 and 293 mm from the front); inside depth needed (503 mm); drawer box width (inside width less 62 mm); drawer side heights (86, 118 mm); the runner's height on the side panel |
| WF.type | must | 38,264 | 0 |  |
| WF.size | must | 38,264 | 0 |  |
| WF.edge | must | 38,264 | 0 |  |
| WF.hinges | must | 38,264 | 0 |  |
| WF.cup | must | 38,264 | 0 |  |
| WF.handle | must | 38,264 | 0 |  |
| WF.track | must | 38,264 | 0 |  |
| WF.data | should | 0 | 38,264 | S Handle hettich H550 W300 0 shelves: acrylic's and membrane's 18 mm (Nucleus keeps no thickness for them); a membrane foil about 0.5 kg/m2; an aluminium profile 0.65 kg a metre; the largest prelam, acrylic and mirror front one 2,440 x 1,220 board less its trim (Nucleus sets none); Hettich's aluminium-frame hinge taken at Tyrox's 7 kg a hinge (its load not published); a mirror front's handle an edge profile, nothing drilled through the mirror; an aluminium-frame loft's top filler in prelam (Nucleus has an aluminium filler); a PU coat about 0.3 kg/m2, and PU made to one board's size (HomeLane's PU-18 sets none; DesignCafe's wardrobe PU 448 to 600 wide); an aluminium frame's board drawer fronts in prelam (PD set board, not which); a glass shade's colour on the page (Nucleus keeps each shade's name, not its colour); S Handle hettich H550 W300 0 shelves: acrylic's and membrane's 18 mm (Nucleus keeps no thickness for them); a membrane foil about 0.5 kg/m2; an aluminium profile 0.65 kg a metre; the largest prelam, acrylic and mirror front one 2,440 x 1,220 board less its trim (Nucleus sets none); Hettich's aluminium-frame hinge taken at Tyrox's 7 kg a hinge (its load not published); a mirror front's handle an edge profile, nothing drilled through the mirror; an aluminium-frame loft's top filler in prelam (Nucleus has an aluminium filler); a PU coat about 0.3 kg/m2, and PU made to one board's size (HomeLane's PU-18 sets none; DesignCafe's wardrobe PU 448 to 600 wide); an aluminium frame's board drawer fronts in prelam (PD set board, not which); a glass shade's colour on the page (Nucleus keeps each shade's name, not its colour) |
| FX.offer | must | 38,264 | 0 |  |
| FX.lift | must | 38,264 | 0 |  |
| FX.data | should | 0 | 38,264 | S Handle hettich H550 W300 0 shelves: a lift-up's fitting re-picked by its power factor at the front type's own weight (WF's weights; K11's ranges, assumed); S Handle hettich H550 W300 0 shelves: a lift-up's fitting re-picked by its power factor at the front type's own weight (WF's weights; K11's ranges, assumed) |
| K1.fitout.fit | must | 10,327 | 0 |  |
| K1.fitout.cutlery | must | 3,044 | 0 |  |
| K1.fitout.maker | should | 9,444 | 883 | [D/D/D]g Handle tyrox H550 W450 fit-out cutlery/basket:cupsaucer/basket:plain: Hettich's inserts are made for InnoTech Atira; in a Tyrox kitchen they are cut or placed loose; [D/D/D]g Handle tyrox H550 W450 fit-out cutlery/basket:cupsaucer/basket:plain: Hettich's inserts are made for InnoTech Atira; in a Tyrox kitchen they are cut or placed loose |
| K1.fitout.data | should | 0 | 9,192 | [D/D]e Handle hettich H550 W450 fit-out cutlery/-: assumed until the drawings come: Hettich OrgaTray 440 cutlery insert: its compartments: one to every 90 mm of width and a 70 mm cross tray at the back (Hettich gives no count) · Hettich OrgaTray 440 cutlery insert: the tray's width taken as the drawer box's inside width; [D/D]e Handle hettich H550 W450 fit-out cutlery/-: assumed until the drawings come: Hettich OrgaTray 440 cutlery insert: its compartments: one to every 90 mm of width and a 70 mm cross tray at the back (Hettich gives no count) · Hettich OrgaTray 440 cutlery insert: the tray's width taken as the drawer box's inside width |
| K1.fitout.opening | should | 374 | 1,329 | [D/D]e Handle hettich H550 W450 fit-out plate/-: 1st Drawer Facia: a 238 mm opening, under the 360 Hettich recommends: a taller carcass or a deeper drawer; [D/D]e Handle hettich H550 W450 fit-out plate/-: 1st Drawer Facia: a 238 mm opening, under the 360 Hettich recommends: a taller carcass or a deeper drawer |
| K1.fitout.loose | should | 3,690 | 1,626 | [D/D]e Handle hettich H550 W900 fit-out thali/-: 1st Drawer Facia: Hettich CargoPlus thali inlet: 164.8 mm to spare each side (the 600 mm cabinet's size); [D/D]e Handle hettich H550 W900 fit-out thali/-: 1st Drawer Facia: Hettich CargoPlus thali inlet: 164.8 mm to spare each side (the 600 mm cabinet's size) |
| K2.top | must | 10,961 | 0 |  |
| K2.pullout | must | 140 | 0 |  |
| K2.fitting.data | should | 0 | 1,210 | P Handle hettich H550 W150: assumed until the drawings come: pull-out rack: runner holes 37 and 293 mm, rack 13 mm in a side, 500 mm long; P Handle hettich H550 W150: assumed until the drawings come: pull-out rack: runner holes 37 and 293 mm, rack 13 mm in a side, 500 mm long |
| K2.corner | must | 3,864 | 0 |  |
| K2.corner.clear | should | 2,436 | 1,428 | B:S Handle hettich H550 W900 blind L door 450 0 shelves: blind 451 mm, under 651: the next run needs an offset of 200 mm (the run solver, loop K13); B:S Handle hettich H550 W900 blind L door 450 0 shelves: blind 451 mm, under 651: the next run needs an offset of 200 mm (the run solver, loop K13) |
| K2.corner.maker | should | 840 | 0 |  |
| K2.basket | must | 230 | 0 |  |
| K2.shelf.over | must | 306 | 0 |  |
| K3.gola.channel | must | 7,752 | 0 |  |
| K3.gola.notch | must | 7,752 | 0 |  |
| K3.gola.top | must | 7,752 | 0 |  |
| K3.gola.profile | should | 0 | 7,752 | S Gola hettich H550 W300 0 shelves: Hettich profiles, 300 mm each: 1 L (9283516) and 0 C (921279700), in any of 6 finishes; the profiles' section (Hettich does not publish it where we could read it): the channel at Nucleus's 35 x 36 mm; each profile held by its end covers and the connector set, no screws into the sides beyond them; S Gola hettich H550 W300 0 shelves: Hettich profiles, 300 mm each: 1 L (9283516) and 0 C (921279700), in any of 6 finishes; the profiles' section (Hettich does not publish it where we could read it): the channel at Nucleus's 35 x 36 mm; each profile held by its end covers and the connector set, no screws into the sides beyond them |
| K4.rails | must | 3,349 | 0 |  |
| K4.back | must | 2,249 | 0 |  |
| K4.sink | must | 700 | 0 |  |
| K4.data | should | 0 | 2,249 | S Handle hettich H550 W500 hinged L: the upright rails' joint: a cam and bolt on a grid line inside the rail, its dowel 32 mm above it; a sink bowl 450 mm front to back, hanging 250 mm under the counter (the sink itself is chosen with the counter top); S Handle hettich H550 W500 hinged L: the upright rails' joint: a cam and bolt on a grid line inside the rail, its dowel 32 mm above it; a sink bowl 450 mm front to back, hanging 250 mm under the counter (the sink itself is chosen with the counter top) |
| K4.hob | must | 1,549 | 0 |  |
| K5.floor | must | 3,360 | 0 |  |
| K5.rear | must | 3,360 | 0 |  |
| K5.fronts | must | 3,360 | 0 |  |
| K5.inside | must | 3,360 | 0 |  |
| K5.data | should | 0 | 3,360 | nbb S Handle hettich H550 W300 hinged L: the sides carried to the floor so the counter lands with the run's (Nucleus draws these from the floor at their own H); a 150 mm skirting unit built for the run's 100 mm plinth; nbb S Handle hettich H550 W300 hinged L: the sides carried to the floor so the counter lands with the run's (Nucleus draws these from the floor at their own H); a 150 mm skirting unit built for the run's 100 mm plinth |
| K6.size | must | 392 | 0 |  |
| K6.box | must | 986 | 0 |  |
| K6.door | must | 986 | 0 |  |
| K6.grid | must | 986 | 0 |  |
| K6.inside | must | 986 | 0 |  |
| K6.data | should | 0 | 986 | L Handle hettich H550 W800 0 shelves: assumed until the sources come: the leaves' widths (each 2 mm short of the panel's edge, 2 mm clear at the fold) until Nucleus's BLC2S formulas are read; the fold hinges' places; L Handle hettich H550 W800 0 shelves: assumed until the sources come: the leaves' widths (each 2 mm short of the panel's edge, 2 mm clear at the fold) until Nucleus's BLC2S formulas are read; the fold hinges' places |
| K6.maker | should | 85 | 0 |  |
| K7.height | must | 4,929 | 0 |  |
| K7.hang | must | 4,929 | 0 |  |
| K7.box | must | 4,929 | 0 |  |
| K7.fronts | must | 4,929 | 0 |  |
| K7.data | should | 0 | 4,929 | S Handle hettich H592 W300 hinged L 0 shelves: the hangers: two concealed cabinet hangers on a wall rail, 65 kg the pair (a typical figure until the maker is chosen); the aluminium-frame glass shutter hung on the maker's hinge for aluminium frames (its cup and plate as the wooden door's); S Handle hettich H592 W300 hinged L 0 shelves: the hangers: two concealed cabinet hangers on a wall rail, 65 kg the pair (a typical figure until the maker is chosen); the aluminium-frame glass shutter hung on the maker's hinge for aluminium frames (its cup and plate as the wooden door's) |
| K8.gola | must | 1,020 | 0 |  |
| K10.size | must | 1,386 | 0 |  |
| K10.blind | must | 792 | 0 |  |
| K11.lift | must | 396 | 0 |  |
| K11.data | should | 0 | 396 | T Handle hettich H304 W450: assumed until the maker's drawings come: the power factor ranges, 12.5 kg a square metre for a front (16 in glass), the mechanism's and the arm's holes; T Handle hettich H304 W450: assumed until the maker's drawings come: the power factor ranges, 12.5 kg a square metre for a front (16 in glass), the mechanism's and the arm's holes |
| K12.height | must | 2,232 | 0 |  |
| K12.fixed | must | 1,980 | 0 |  |
| K12.reach | must | 2,232 | 0 |  |
| K12.data | should | 0 | 2,232 | S Handle hettich H1296 W300 hinged L 0 shelves: a full-height door's handle with its top 1,100 mm over the floor; the appliances' niches: an oven at least 585 high, a microwave 450, each 560 wide and 550 deep (typical makers' drawings until a model is chosen); S Handle hettich H1296 W300 hinged L 0 shelves: a full-height door's handle with its top 1,100 mm over the floor; the appliances' niches: an oven at least 585 high, a microwave 450, each 560 wide and 550 deep (typical makers' drawings until a model is chosen) |
| K12.changed | should | 0 | 1,432 | S Handle hettich H1296 W300 hinged L 0 shelves: read from Nucleus with a change: Plain Shutter read on the box (H - 2 from 1 up), not over a skirting (H-(100+8+2+2) from 100+8+2 up); S Handle hettich H1296 W300 hinged L 0 shelves: read from Nucleus with a change: Plain Shutter read on the box (H - 2 from 1 up), not over a skirting (H-(100+8+2+2) from 100+8+2 up) |
| K12.bays | must | 252 | 0 |  |
| W4.height | must | 8,462 | 0 |  |
| W4.plinth | must | 8,462 | 0 |  |
| W4.box | must | 8,462 | 0 |  |
| W4.depth | must | 8,462 | 0 |  |
| W4.open | must | 8,462 | 0 |  |
| W4.inside | must | 8,462 | 0 |  |
| W4.data | should | 0 | 8,462 | S Handle hettich H400 W300 hinged L 0 shelves: W2's plinth board: flush with the carcass front, screwed up into the bottom at its ends and middle; push to open: W1's latch on the bottom behind each door's free edge (Hettich Push to open, 2 screws 16 apart, 30 in), its hinges without a spring; a push-to-open drawer on its runner's push-to-open version, on the same holes; an aluminium-frame glass shutter hung on the maker's hinge for aluminium frames, its plate on the same grid lines (as K7 and K12); Tyrox's runner (500 mm, 503 inside, assumed in makers.mjs): with it, Tyrox's drawers and the wooden-box systems (Actro 5D, Tyrox telescopic) fit only the 560 deep storage units; S Handle hettich H400 W300 hinged L 0 shelves: W2's plinth board: flush with the carcass front, screwed up into the bottom at its ends and middle; push to open: W1's latch on the bottom behind each door's free edge (Hettich Push to open, 2 screws 16 apart, 30 in), its hinges without a spring; a push-to-open drawer on its runner's push-to-open version, on the same holes; an aluminium-frame glass shutter hung on the maker's hinge for aluminium frames, its plate on the same grid lines (as K7 and K12); Tyrox's runner (500 mm, 503 inside, assumed in makers.mjs): with it, Tyrox's drawers and the wooden-box systems (Actro 5D, Tyrox telescopic) fit only the 560 deep storage units |

## Coverage of the modules mapped to this box

| | Modules | HomeLane | DesignCafe | Homes | Pieces |
|---|---:|---:|---:|---:|---:|
| covered | 0 | 0 | 0 | … | … |
| covered with a difference | 0 | 0 | 0 | … | … |
| not covered | 0 | 0 | 0 | … | … |


## Regression

Nothing repeats: no configuration or module is already live elsewhere; K1 still passes 20090 of 20090, K2 still passes 13860 of 13860, K3 still passes 17061 of 17061, K4 still passes 3532 of 3532, K5 still passes 11523 of 11523, K6 still passes 1644 of 1644, K7 still passes 2880 of 2880, K8 still passes 1782 of 1782, K9 still passes 810 of 810, K10 still passes 1512 of 1512, K11 still passes 768 of 768, K12 still passes 2844 of 2844, K13 still passes 192 of 192, W1 still passes 15960 of 15960, W2 still passes 1890 of 1890, W3 still passes 648 of 648, W4 still passes 10548 of 10548.
