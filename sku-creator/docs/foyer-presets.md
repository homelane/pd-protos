# Foyer boxes and presets

PD, 2 Nov 2026: "create some Foyer presets ... a set of fixed boxes in width. The height is a variable, and we fit the number of boxes based on the space available. Once you build these specs out, we will instruct spacecraft to fit to space using these modules and presets. The presets are primarily talking about style."

- **Boxes** do the work. Each is a HomeLane foyer module from the module library, made at fixed widths and, where the module allows, any height in its range in 50 mm steps.
- **Presets** are the styles. Each is a few boxes, its look (fronts, carcass, handles) and a fit that says how it fills a wall of any width it is for.
- **SpaceCraft** is the next step: lay a preset on a foyer wall with the fit below (not built yet).

## The boxes

The foyer grid is 450 and 600 mm wide. Talls are two boxes wide: 900 or 1200. All seven are live (PD approved them, 2 Nov 2026) and go to SpaceCraft under Living, Foyer, with roles of their own: foyerBox (the FB boxes and F-B1SBOS), foyerTall (FT2S-S) and foyerRack (the flap racks). A first design's shoe rack (shoeRack) is unchanged until SpaceCraft lays the presets.

| Code | What it is | Width | Height | Depth | MRP at its own size |
|---|---|---|---|---|---|
| FB-1S-V-S | Shoe box, one door, ventilated (back rippers, skirting gap) | 450 or 600 | 500 to 900 | 380 or 430 | ₹… (600 x 900) |
| FB-2S-V-S | Shoe box, two doors, ventilated | 900 | 500 to 900 | 380 or 430 | ₹… (900 x 900) |
| FB-1S1DR-V-S | Shoe box, a drawer for keys over a shoe door, ventilated | 450 or 600 | 900 | 430 | ₹… (600) |
| F-B1SBOS | A door over an open shelf for the shoes worn every day | 600 | 1080 | 380 | ₹… |
| FT2S-S | Foyer tall, two doors | 900 or 1200 | 1800 to 2100 | 430 | ₹… (900 x 2100) |
| SR1FD1BD | Flap-down shoe rack, one 400 mm flap, a drawer under, 300 deep | 450 or 600 | 530 | 300 | ₹… (600) |
| SR3FD1BD | Flap-down shoe rack, three flaps, a drawer under, 300 deep | 450 or 600 | 1350 | 300 | ₹… (600) |

Already live and used by the presets: SR2FD1TD (two flaps and a top drawer, 450 or 900 wide), MSOCPW50VF (a mirror on a colour panel with a 50 mm frame), OW-UNIT (an open wall box), WP-HP-SQ (a wall panel).

- **Heights** a box can't change (the drawer box, the open-shelf box, the flap racks) are the module's own. A flap rack gets taller by its number of flaps: 530, 1050 or 1350.
- **Prices** are the price rule's (full cost times the woodwork markup). A smaller or lower box is priced by what it costs to make, as every library unit is.
- **Construction** is HomeLane's Foyer CID V3: flaps 400 mm high (shoes to UK 11.5, no high boots), magnetic catches, a 10 mm gap for the flap, handles 60 mm from the top, back rippers and a 25 mm skirting gap on the ventilated boxes.

## The presets (styles)

Six, live (PD approved them, 2 Nov 2026; release 58). Three keep the codes they were made with although their colours changed (WALNUT is the warm wood, GRAPHITE-PANEL the French blue, INDIGO-OPEN the turquoise); a recode keeps the old codes as aliases.

| Code | Style | Fronts / carcass / handles | Repeats | Walls it fits |
|---|---|---|---|---|
| PRE-FOYER-WALNUT | Shoe boxes under a framed mirror | Reserve Wood laminate / Walnut / knobs | FB-1S-V-S, 2 to 6, mirror over the middle | 900 to 3750 |
| PRE-FOYER-OLIVE-TALL | A tall at the left, drawer-top shoe boxes, an open shelf over each | Olive Green PU / Tectona Teak / bars | FB-1S1DR-V-S, 2 to 4, a shelf over every box | 1800 to 3450 |
| PRE-FOYER-TERRA-SLIM | Three-flap racks, 300 deep, for a narrow foyer, mirror over | Terra Braun PU / Walnut / knobs | SR3FD1BD, 2 to 5 | 900 to 3150 |
| PRE-FOYER-GRAPHITE-PANEL | Low shoe boxes under a panel as wide as the run, a mirror on it | French Blue PU / Persian Blue / bars | FB-1S-V-S at 750 high, 2 to 4; the panel spans them (at most 2100) | 900 to 2250 |
| PRE-FOYER-TEAK-FULL | A tall each side, shoe boxes and a mirror between | Urban Teak fluted laminate / Tectona Teak / bars | FB-1S-V-S at 430 deep, 2 to 4 | 2700 to 4350 |
| PRE-FOYER-INDIGO-OPEN | Boxes with an open shelf for everyday shoes, mirror over | Absinthe Turquoise PU / Samber Acacia / knobs | F-B1SBOS, 1 to 5 | 600 to 3150, in 600 mm steps (see below) |

- **Colours.** Every shade is digitised (its colour and texture show in 3D) and none is white. The carcass shows on open shelves and end panels, so it takes a colour of its own.
- **Prices.** As built, from ₹… (two open-shelf boxes) to ₹… (two talls and two boxes): the sum of the parts at their approved prices.
- **Open-shelf preset.** Its box comes only 600 wide, so it fits 600 to 750, 1200 to 1350, 1800 to 1950 mm and so on. The rule says so as a warning. The others fit every wall in their range.
- **Mirrors in SKU Creator's 3D.** SKU Creator draws a preset's fronts in the preset's own front colour, so its mirror shows in that colour there. The mirror is made as a mirror.

## The fit

It is stored on each preset as `geometry.preset.fit` and goes out in the SpaceCraft catalogue on the preset's item as `fit`, with each part's `index`.

```
fit: {
  run: [0, 1, 2],                  // the parts that repeat: copies of one box, side by side
  widths: [450, 600],              // the widths a copy takes (the box's fixed widths)
  min: 2, max: 6,                  // fewest and most copies
  over: [{ part: 3, follow: 'centre' }],   // 'centre' over the middle, 'span' as wide as the run, 'each' one per box
  filler_max_mm: 150,              // what the boxes leave is closed by a filler in 50 mm steps, up to this
  wall_mm: { min: 900, max: 3750 } // the walls it is for
}
```

How a wall is filled (`fitPreset` in `packages/core/src/generators/preset.ts`):

1. **Ends.** The parts at the run's ends (a tall) stay as they are. The run gets the wall less what they take.
2. **Boxes.** Of every count from min to max and every mix of widths, it takes the one that leaves least uncovered. On a tie, one width for all, then fewer boxes. A part set to span the run caps it at the widest that part is made.
3. **Order.** Wider boxes go in the middle, the same widths mirrored about it.
4. **Leftover.** It is closed with a filler in 50 mm steps up to `filler_max_mm`; under 50 mm is scribed. If more is left, no number of boxes fits and the result is null.
5. **Height.** Given a height, every box in the run is made to it (inside its range), and the parts over the run move with it.
6. **Parts over the run.** A mirror stays centred. A panel is made as wide as the run. A wall box goes over every box, as wide as its box.

The must-have rule `ps.wall-fit` checks a preset's fit:

- the run is copies of one box, on that box's own widths and steps;
- every part on the run says how it follows it;
- a part over every box can be made as narrow as the boxes;
- the preset fits both its narrowest and widest wall.

Walls in between that no count fits are a warning. Tests: `server/src/services/rules/preset.test.ts`.

## What SpaceCraft needs to do (not built)

- Give the foyer a wall to fill: the foyer's free wall run, the main door's landing clear (the rules already send `doors.foyerReachMm` and `foyerDepthMm`).
- Pick a preset by the brief's style and by `wall_mm`; a preset with a warning fits only the walls it lists.
- Lay it with the same rule as `fitPreset`: the boxes as their own catalogue items (by code, at the widths and height fitted), the ends, the parts over them, and the filler.
- Price the laid-out foyer from its boxes, as any design is priced, not from the preset's own price at its built width.

## Waiting on PD

- **Codes:** whether to recode the three whose colours changed.
- **Decide** which styles stay. Each is a proposal.
