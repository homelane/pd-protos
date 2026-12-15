# The bed rulebook

*Written from `real/beds/rules.ts` by `npm run rules:doc`; change a rule there, never here. Rules 2026-11-18.1.*

Every bed the 3D Studio dresses follows these rules, whoever or whatever makes it. The dressing
(`real/beds/dress.ts`) takes every number from the rulebook, and each bed is checked against every rule before the
studio keeps it. A bed that fails a **must** is marked failed, with the rule's words. A **should** is reported and
the bed is kept.

## How a bed is made

1. **The frame** is the SKU's own design in SKU Creator V2, at its own settings, its bedding off. Every part is rebuilt
   in detail: cushions rounded and puffed, tufted pads domed, posts turned.
2. **The fabrics** are scans (Poly Haven, CC0), tinted to the SKU's colour at their real size.
3. **The bedding** goes on the design's own mattress platform: mattress and fitted sheet, quilted comforter turned down,
   sleeping pillows, cushions, a throw. Its colours come from the frame's.
4. **The room's shading** is baked on and smoothed.
5. **The file** is checked against the budget. Over it, the frame is drawn again at lower detail until it fits.
6. **Every rule** is checked; the results go with the model.

## The rules

### Frame

| Rule | | Why |
|---|---|---|
| The frame is the SKU's own design at its own settings, every part rebuilt in detail; nothing about the frame is restyled. | **must** | The bed shown is the bed sold. |
| Upholstery is a scanned fabric at its real size, tinted to the SKU's own colour, with its sheen. | **must** | Fabric reads as fabric only with its real weave or pile at its real scale. |

### Mattress

| Rule | | Why |
|---|---|---|
| The mattress fills the bed's platform, within 60 mm of it each way, 180 to 230 mm thick. | **must** | A mattress too small or too thin is the first thing that looks wrong. |
| It wears a fitted sheet in a scanned cotton, never plain white. | **must** | Real sheets have a weave; plain white is never a HomeLane look. |

### Comforter

| Rule | | Why |
|---|---|---|
| Each edge of the comforter stands at least 8 mm clear of the frame below it, so it falls past the bed box and never cuts into it. | **must** | Cloth through wood is the surest sign of a fake. |
| It falls 240 mm over a double's sides and 200 mm over a single's, its hem at least 120 mm above the floor, the bed box showing below. | **must** | A made bed: the comforter covers the mattress and the box shows. |
| It is turned down at the head, its top edge 25 to 35% of the mattress's length from the head, its reverse showing. | **must** | A turned-down comforter reads as a bed someone made, and shows the sheet and pillows. |
| It is quilted in cells of 220 to 280 mm, puffed between soft stitched seams. | **must** | Puff is what makes a comforter look soft and full. |
| Its colour goes with the frame's (a warm neutral, lighter than the frame), never plain white; a child's may be printed. | **must** | Bedding that goes with the bed; no white (PD, 15 Oct 2026). |

### Pillows

| Rule | | Why |
|---|---|---|
| Two sleeping pillows on a bed 1200 mm wide or more, one on a single or a child's bed (a child's bed is always styled as a single). | **must** | How beds are made. |
| Each is 550 to 920 mm wide, 380 to 520 mm tall and 140 to 230 mm thick (filled). | **must** | Real pillow sizes; too thin and they look like boards. |
| They are propped against the headboard, tipped back 55 to 75 degrees from upright, as the bed design poses them. | should | Propped pillows show their faces and read as a made bed. |
| Each has its piping on its true seam (never through a face), dog-eared corners, folds from the corners and along the seams, and a slept-in hollow; in a scanned cotton. | **must** | These are what make a pillow look filled and soft rather than moulded. |

### Cushions

| Rule | | Why |
|---|---|---|
| A double has three cushions (two of 460 mm, a smaller one in front in the middle), a single one. | should | A styled bed in proportion. |
| A double's cushions mix at least two textures (velvet and teddy fleece), their colours deeper than the comforter. | should | Texture and colour contrast are what a styled bed shows. |

### Throw

| Rule | | Why |
|---|---|---|
| A throw lies across the foot over the comforter, its near edge about 620 mm from a double's foot (520 mm on a single), in a chunky knit. | should | The finishing layer of a made bed. |

### Fabrics

| Rule | | Why |
|---|---|---|
| Every fabric is a scanned one, except the chunky knit (its loops are bigger than any scan). | **must** | Generated textures read as computer graphics close up. |
| Each scanned fabric repeats at its real size (its scan's width), never stretched or shrunk. | **must** | A weave at the wrong scale looks like a print. |
| Velvet and cotton carry their sheen (the soft light along the pile or the thread). | **must** | Sheen is what tells velvet from felt. |

### Light

| Rule | | Why |
|---|---|---|
| The room's soft shading is baked on the model and smoothed: creases, the gaps between pillows, under the turn-down. | **must** | Contact shadow is what puts things on each other; smoothing keeps it from looking like dirt. |

### File

| Rule | | Why |
|---|---|---|
| Within its level's budget: full at most 6,50,000 triangles and 40 MB, room 2,20,000 and 12 MB, light 1,30,000 and 5 MB, tiny 90,000 and 3 MB. | **must** | It has to open in a browser; a room holds several beds. |
| The file says the bedding is styling, not sold with the bed, and which rules made it. | **must** | Never show a customer something as included that is not. |

## The numbers

In millimetres unless said. `BED` in `real/beds/rules.ts`.

```json
{
  "doubleFromMm": 1200,
  "mattress": {
    "thickMm": 202,
    "cornerMm": 48,
    "fitMm": 60,
    "thickRange": [
      180,
      230
    ]
  },
  "comforter": {
    "clearMm": 8,
    "dropMm": {
      "double": 240,
      "single": 200
    },
    "hemAboveFloorMm": 120,
    "turnDownAt": 0.3,
    "turnDownRange": [
      0.25,
      0.35
    ],
    "quiltMm": {
      "adult": 260,
      "kids": 230
    },
    "quiltRange": [
      220,
      280
    ],
    "loftMm": 52
  },
  "pillow": {
    "widthRange": [
      550,
      920
    ],
    "heightRange": [
      380,
      520
    ],
    "thickRange": [
      140,
      230
    ],
    "kidsMaxWidthMm": 700,
    "fillMm": 30,
    "leanRange": [
      55,
      75
    ]
  },
  "cushion": {
    "double": [
      460,
      460,
      380
    ],
    "single": [
      380
    ],
    "thickMm": 150
  },
  "throw": {
    "fromFootMm": {
      "double": 620,
      "single": 520
    },
    "depthMm": {
      "double": 440,
      "single": 360
    }
  },
  "shading": {
    "cellMm": 8,
    "reachMm": 160,
    "strength": 0.6
  },
  "budget": {
    "maxTriangles": 650000,
    "maxMb": 40
  },
  "levels": {
    "full": {
      "label": "Full",
      "texPx": 2048,
      "frame": 1,
      "bedding": 1,
      "maxTriangles": 650000,
      "maxMb": 40
    },
    "room": {
      "label": "Room",
      "texPx": 1024,
      "frame": 0.6,
      "bedding": 0.6,
      "maxTriangles": 220000,
      "maxMb": 12
    },
    "light": {
      "label": "Light",
      "texPx": 512,
      "frame": 0.45,
      "bedding": 0.4,
      "maxTriangles": 130000,
      "maxMb": 5
    },
    "tiny": {
      "label": "Tiny",
      "texPx": 256,
      "frame": 0.3,
      "bedding": 0.28,
      "maxTriangles": 90000,
      "maxMb": 3
    }
  },
  "detail": [
    1,
    0.7,
    0.5
  ]
}
```

## Making a bed another way

- **In the studio:** open it. The Real view dresses it by these rules and shows each result.
- **A sweep:** `npm run real:check` dresses a sample of V2's live beds and lists every failure; `-- --all` takes every bed, `-- <code>` one.
- **By hand or by an agent:** build it with `dressBed` (`real/beds/dress.ts`). A bed made any other way is measured
  into `BedFacts` and passed to `checkBed`, and must pass every must.
- **A new rule or number:** change `rules.ts`, run `npm run rules:doc`, `npm test`, and `npm run real:check`.
