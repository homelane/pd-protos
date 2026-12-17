# Hardware in V3: how the makers' own references go into our designs

V3 draws and checks every hinge and drawer system from the maker's own material: the catalogue gives the numbers, the maker's videos give the shape and the movement, and HomeLane's Nucleus says which ones we actually sell. This page records, for each piece of hardware, what we took from where, what went into the rulebook and the 3D, and what is still drawn by eye.

## The method, for any new piece of hardware

1. **Numbers from the catalogue.** Hole positions, lengths, depths, side heights, loads. These are the maker's published figures, kept in `src/makers.mjs` (drawer systems) and the rule files, each with its source. Research and URLs are in SKU Creator V2's `docs/construction-research/kitchen-hardware.md`.
2. **Shape and movement from the maker's videos.** Hettich publishes technical briefings and assembly animations. We watch the parts close up (which part stays on the cabinet, which moves with the front, how they join) and draw that in `web/view3d.js`. A video gives the look, not dimensions, so these shapes are marked as drawn by eye.
3. **What we sell from Nucleus.** The hardware table in the Nucleus config dump (staged by SKU Creator V2, read only, names, brands and enabled flags only, never a price) says which variants HomeLane and DesignCafe actually offer. That goes in each maker's `sells`.
4. **Checks by code.** Every number the rulebook holds is checked on every configuration of every loop (`npm run loop -- <id>`): runner holes on the 32 mm grid, runner length fits the inside depth, drawer box width, and so on. What a maker does not publish is listed in the profile's `unknown` or `assumed`, and the check `K1.maker.data` says so on the page.

## Hinge: Hettich Sensys 8645i

- **References**
  - Video: [Sensys: the designer hinge with integrated Silent System](https://www.youtube.com/watch?v=Y_aLPBbur3w) (Hettich Group). The hinge on the side panel close up at about 1:35, the door opening to 95 degrees at about 2:30.
  - Videos: [Sensys wide-angle hinges, technical briefing](https://www.youtube.com/watch?v=sBduX7uMtN0), [Intermat hinge series, technical briefing](https://www.youtube.com/watch?v=C2njYsVZX0E), [Adjusting cup hinges and doors](https://www.youtube.com/watch?v=56cqwMnKRz0).
  - Catalogue: cup 35 mm across and 12.8 mm deep, cup screws on the TH 52 x 5.5 pattern, cross mounting plate on the 37 mm hole line with its screws 32 mm apart, 110 degrees, Silent System built in.
- **What we drew** (`web/view3d.js`, the door's hinges)
  - On the door: the cup in its oval flange with the two screws, and the hinge's boss coming out of the cup. These turn with the door.
  - On the side panel: the cross mounting plate and the curved arm clipped on it, with its two adjusting screws. These stay put.
  - Between them: two links, worked out again on every frame from the door's angle, so the hinge folds round the side panel's front edge as the door opens and nothing passes through the box.
- **Published:** cup size and depth, hole line, screw spacing, opening angle. **Drawn by eye:** the shape of the arm, plate and links, and the path of the links.
- **What we sell:** not read yet for hinges. Hettich also makes Onsys, a lower-priced concealed hinge; the next step is to read which hinges Nucleus offers to HomeLane and DesignCafe and add a hinge tier the same way as the drawers below.

### From Hettich's CAD (11 Dec 2026)
PD: "Download the Hettich CAD file and see if you can use that to draw it out." Hettich's shop (shop.hettich.com, de_EN) offers 3D CAD per article as a zipped DXF. Each holds one ACIS solid (SAT v400, its text stored as 159 minus each character). `scripts/cad-mesh.mjs` decodes it, follows every face's loops of edges (lines and circle arcs), and triangulates each face in its own surface (planes flat, cones unrolled), into `data/hardware/<part>.json`:
- `hettich-sensys-8645i.json`: the hinge, article 9071238 (closed), 127 faces
- `hettich-cross-plate-9075063.json`: the cross mounting plate, distance 5.0 mm (CAD article 9071668), 137 faces

Since then, the same way, from the articles' own pages (the CAD file is often another article's: a set shares one drawing):
- `hettich-innotech-atira-side-70-470.json`: InnoTech Atira drawer side, 70 mm, NL 470, silver, 9194398 (left and right)
- `hettich-quadro-v6-silent.json`: Quadro V6 Silent System runner for InnoTech Atira, 350 mm, 16 mm sides, 9290625 (CAD 45299)
- `hettich-avantech-you-side-101.json` and `-187.json`: AvanTech YOU side sets, 101 and 187 mm, NL 400, anthracite, 9353424 and 9353442 (CAD 9353338 and 9353356)
- `hettich-actro-you-runner.json`: Actro YOU runner, L 40 kg, 500 mm, 9318192 (CAD 9257008)
- `hettich-handle-matrica-160.json`: ProDecor handle Matrica, 160 mm pitch, 9112994

A file may hold several solids (a side set is 7); `cad-mesh.mjs` reads them all. The drawers in `web/view3d.js` now use the sides: InnoTech Atira's at its own 70 mm, its length fitted to the runner, a gallery rail above it on a taller drawer; AvanTech YOU's 101 or 187 mm side, the nearer one, fitted to the drawer's height and length (so a 139 or 251 side is the maker's section stretched, not its own file). The runners and handle are on the Hardware page only so far. Not on Hettich's shop: the Gola profiles (V3's articles come from Hettich India and Nucleus), so they stay drawn from their published section.

Spitze, HomeLane's and DesignCafe's brand (an agent read its site, 11 Dec 2026, `data/makers-proposed/spitze-run.json`): no CAD for anything, PDF brochures only. Its cabinet handles ZD1 to ZD28 give hole centres (mostly 96, 160, 224, 288; ZD12 alone on the 32 mm step, 128 to 320); its profile and wardrobe handles give lengths only; Gola L and C and vertical Gola exist with five finishes; no G-profile or edge pull; Slimbox drawers 88, 120 and 171 mm with a published size table. No fixings, hinge cup or runner holes are published.

`web/view3d.js` places them in every hinged door: the plate on the side panel 37 mm in, the cup in the door. The cup, flange and boss turn with the door; the arm stays on the plate. The two links between them are still drawn, not the maker's, since the CAD is the closed hinge only. Without the files the drawn hinge stands in. The shape is now the maker's; the movement is still drawn by eye. Some faces of curved surfaces triangulate with spikes and are being cleaned up.

## Drawer systems: the standard and the premium platform

Hettich sells two metal-side drawer platforms that HomeLane offers, both with soft close built into the runner (Hettich's Silent System):

| | InnoTech (and InnoTech Atira) | AvanTech YOU |
|---|---|---|
| Tier | Standard | Premium (Hettich India calls it its premium linear drawer system) |
| V3 maker profile | `hettich` | `hettich-avantech` |
| Side | Double-walled steel, rounded top, silver | One slim flat steel wall, anthracite |
| Runner | Quadro V6, concealed under the side | Actro YOU / Quadro YOU, concealed under the side |
| Lengths (mm) | 260, 300, 350, 420, 470, 520 | 270 to 600 |
| Runner holes from the front (mm) | 37, then 197, 261 or 293 | 37, then 197, 261 or 293 |
| Inside depth needed | Hettich's table (NL + 15 to + 24) | NL + 3 |
| Drawer bottom width | Inside width less 76.5 (16 mm sides) | Inside width less 24 |
| Side heights (mm) | 70, 144, 176 | 77, 101, 139, 187, 251 |
| Loads (kg) | 30, 50 | 10, 30, 40, 70 |
| HomeLane sells (Nucleus) | InnoTech silver, normal and pot and pan sets, 350 and 470 mm, 30 kg | AvanTech YOU anthracite H101 and H187, 350 and 500 mm, 30 kg; the narrow pull-out H101 + H187 |
| DesignCafe sells (Nucleus) | InnoTech silver 70 and 144, 350 to 620 mm; InnoTech Atira silver 70 and 144, 470 mm | AvanTech YOU anthracite H101, H187 and H251, 500 mm, 40 kg |

- **References**
  - InnoTech Atira: [technical briefing](https://www.youtube.com/watch?v=yFtqcTq47Qk), [assembly, installation and adjustment](https://www.youtube.com/watch?v=UujNQi8EC10), [Push to open Silent](https://www.youtube.com/watch?v=slegS0my64Y) (all Hettich Group); installation sheets MTA 9 308 359 01 and MTA 9 218 420 02.
  - AvanTech YOU: [assembly animation](https://www.youtube.com/watch?v=d7qvBNBZuOI), [assembly animation in brief](https://www.youtube.com/watch?v=9fzinnZ3kmE) (Hettich Group), [premium linear drawer system](https://www.youtube.com/watch?v=XBd3ujLcpDo) (Hettich India); AvanTech YOU catalogue 2020.
- **What we drew** (`web/view3d.js`, the drawer branch; the look is each profile's `look` in `src/makers.mjs`)
  - The drawer side as the maker's: InnoTech double-walled with its rounded top and front cap in silver, AvanTech YOU a slim flat wall with a fine chamfer in anthracite.
  - The runner concealed under the side, in three members: the cabinet member with its flange screwed to the side panel (it stays), the middle member (it travels half as far as the drawer, as a full-extension runner does), and the drawer member under the drawer side (it moves with the drawer).
  - Soft close: the last 40 mm of a close is taken slowly into the closed position, as the Silent System damper does. The 40 mm is drawn by eye; Hettich does not publish the damper's travel. The damper itself is drawn as a small block at the back of the runner.
- **Published:** every number in the table above. **Not published:** the runner's height on the side panel (Hettich draws it without labels); we keep the same assumed height for both platforms and list it in each profile's `unknown`.

## Wardrobe lift: Hettich Duo Lift 15, or Häfele's (loop WI)

PD, 11 Dec 2026: "go with Hettich Duo Lift 15 and get its mesh built ... Should also get the Häfele one, so customers can choose." Each wardrobe bay with a lift names its maker (`LIFTS` in `src/rules/internals.mjs`); Hettich's is the default, and where it won't go the composer takes Häfele's and says why.

- **Hettich Duo Lift 15** (article 0042507, India; HomeLane fitted it last year). Published (FFA 2022 India, p.204): 750 to 1,150 inside, 15 kg, a housing on each side on the 32 mm system, able to sit where the hinges are. Drawn on the Duo Lift 18 installation sheet and read by eye: the housing 180 along the side and 290 tall, 40 off it, its holes on the row 37 from the front edge, at least 530 from the top panel to the fixing, the arm swinging the rail 760 down.
- **Its shape is Hettich's CAD.** Duo Lift 15 has no CAD of its own on Hettich's shop; Duo Lift 18 (article 9079882) is the same body in the same width band. Its DXF (4 ACIS solids) meshed by `scripts/cad-mesh.mjs` into `data/hardware/hettich-duo-lift-18.json`: 120 faces, none skipped, 750 × 300 × 929 mm, the rail raised. In it the raised rail's centre is 480 over the housing's top. `web/view3d.js` draws it in the bay, stretched to the bay's width (the right housing and the rail's end move over, the pull rod to the middle).
- **Assumed:** where the housing's 2 holes sit in it (the upper 40 under its top, 32 apart), its front edge 20 back from the box front.
- **Häfele Dresscode lift:** width bands 440 to 610, 600 to 1,000, 770 to 1,200 and its fixing in the rear row (Häfele's catalogue pages); the rail 80 under the top, pulled down 600 and its brackets assumed. No CAD yet: its arms are drawn as blocks.
- **What it means:** Hettich's 750 minimum takes a wide bay: a two-door box used as one bay. Split into two bays (about 430 to 580 each), a box takes Häfele's.

## The CAD studio (11 Dec 2026)

PD: "build tools using Claude, where you can upload the CAD files and it builds out the details completely. All you have to do is ingest it." The studio at `/studio.html` does the method above for any part:

1. **Ingest (code).** A zip is opened; the 3D file in it is meshed: Hettich's DXF with ACIS solids by `src/cad/acis.mjs` (what `scripts/cad-mesh.mjs` did, now a library), STEP, IGES and BREP by OpenCascade (`src/cad/occt.mjs`). A maker that publishes no CAD (Spitze, Gola profiles) is taken as a drawing or photo.
2. **Read (Claude).** From the maker's page and sheets, the mesh's facts and pictures of it: the part's kind, its numbers each with a source, what is not published, its axes to V3's (right, up, front), the point it is placed by, its mounts and its motion. From a drawing it also proposes the shape as boxes and cylinders, marked drawn from the drawing.
3. **Check (code).** The frame is a turn, not a mirror; stated sizes match the mesh along the axes they are mapped to; a handle's pitch matches the spacing of its screw holes; a moving part is neither none nor all of the part; every number has a source. Then Claude reviews pictures of it fitted and moving.
4. **Approve (a person, by name).** Only with every must holding. The part and its spec go into `data/hardware/` and `index.json`, and show on the Hardware page. Claude never approves.

Not yet: placing an approved part in the units by its spec (today view3d places its parts by hand-written code), and a STEP or IGES file from a maker tried end to end.

## What changes in the designs because of this

- A kitchen's order names its maker and drawer system (one per kitchen, PD, 8 Dec 2026). Picking AvanTech YOU in place of InnoTech changes the runner length (500 in place of 470 in a standard base box), the drawer box width, the side heights picked for each drawer front, and the look; the side panel's holes stay the same (both on 37 mm then 32 mm steps).
- Every loop runs every configuration at every maker, so AvanTech YOU is checked across kitchens and wardrobes the same as InnoTech.
- The page shows each system's tier, its soft close and what HomeLane and DesignCafe sell it as, beside the maker buttons.

## Next

- Read which hinges Nucleus offers (Sensys, Onsys or others) and give hinges a tier the same way.
- Take each system's usage from last year's homes (Atom's quote store or Snowflake), so the page can say how often homes chose the premium platform.
- Ask Hettich for CAD files of the hinge and runners to replace the shapes drawn by eye (a download needs PD's yes).
