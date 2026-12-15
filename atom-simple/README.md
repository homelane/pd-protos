# Atom Simple Alterego

A simpler Project Atom beside the full one (PD, 2 Dec 2026: "a separate, simpler version of this that has all the
utilisation data, the catalogue based on the utilisation data, and just the key sections that are confirmed and fixed. It
also has the visual section of the modules and the structure. What I want to separate is that the internals become a
separate section of their own, and the structure sits with the facade only, separately.")

Three pages, HomeLane and DesignCafe apart (the brand switch at the top), projects and quantities only:

- **Utilisation**: last year's R2P homes (12 months to 28 Nov 2026, each home on its R2P quote). Homes (both brands side
  by side: cities, size of home, rooms with modules), Modules by room, Standard and made to measure, Materials.
- **Catalogue** (PD, 2 Dec 2026: "build the entire catalogue with a choice between A, B, or none ... so that [the catalogue
  team is] able to make choices here, and we can store those choices in the backend"): every category of Atom's working
  catalogue (13 categories, about 6,700 items), each item A, B or none for HomeLane and for DesignCafe. Sections PD has
  confirmed (the 6 boards and the 15 decorative prelam colours, 1 Dec 2026) show his decision; every other section shows
  Atom's pre-work as a proposal until someone chooses. A choice is kept on this server with the person's name and the
  time (`.data/choices.json`); undo takes it back; Recent choices lists them; Download the catalogue (CSV) gives the whole
  catalogue with the tiers in force.
- **Modules**, in 3D on Atom's own canvas:
  - **Structures and every facade** (PD, 2 Dec 2026: "pick and have a list of structures. And against each structure ...
    showcase the universe of facades or fronts that are possible"): the 201 structures Atom's module kit keeps on what
    homes chose (per room set, 99% of the pieces, or 1% of either brand's homes), each with every set of fronts Nucleus
    allows on it, both brands: shutters, drawers, glass shutters, aluminium frames with glass, lift up and flap down,
    sliding, jaali, open; how each opens (handle, G-profile, Gola, push to open); the finishes it takes (laminate, acrylic,
    membrane, PU, veneer, prelam, aluminium frames) with how many finish series; the glass on glass and aluminium fronts
    (clear, frosted, tinted, fluted, lacquered, mirror, fabric, cane); and last year's pieces and homes. A front opens in
    3D; a finish homes chose on it, or a glass, recolours the fronts.
  - **Structure and facade, as chosen** (each box with the fronts it was chosen with last year, every drawer and
    pull-out whole, drawn without its internals) and **Internals** (shelves, partitions, panels and inner drawers behind a
    shutter, green in the box drawn faint), each with its utilisation; the hardware split the same way (fittings of the box,
    the fronts and the drawers; fittings inside).
  - Every module comes apart in 3D as PD asked of Atom's fly-by on 3 Dec 2026 (below): Fly by or Take apart slides each
    drawer and pull-out out whole and swings each shutter open on its hinges, and a line under the canvas says how.

## Run it

```
npm run build     # reads Atom's quote store, writes .data/utilisation.json (about 3 s)
npm start         # http://127.0.0.1:5289 (builds first if there is no .data yet)
npm test
```

Rebuild after Atom rebuilds its quote store or module lists. The Catalogue page reads Atom's working catalogue live, so it
follows `npm run abc` there and every change the category team makes on Atom's page without a rebuild here.

## Module prices

PD, 2 Dec 2026: "add the pricing piece to the modules ... the direct cost price of goods used without calculating
wastage and the selling price based on different sizes. Just plug it in the modules tab". `npm run prices`
(`src/prices.mjs`) reads Project Atom's module pricing (`.data/prices.json` there, `npm run prices` in Atom) into this
app's `.data/prices.json`: for every module with a box, at each width step and at its smallest and largest size, its
list price (Nucleus's own bill with its markup, the October 2026 version, Bengaluru, before any discount, in the
reference configuration) and its material cost (the materials in that bill at HomeLane's buying price, as the bill
counts them: no wastage, which the bill does not add, and no factory work, logistics or installation), each split into
structure and facade and internals. DesignCafe's modules carry no markup in Nucleus, so they show a cost and no list
price. A module's page has the table; the module lists (Structure and facade, Internals, Structures and every facade)
show each module's range. Only these totals are kept, never a markup, rate or input's price.

## The copy on Vercel, view only

PD, 2 Dec 2026: "deploy it using Vercel. With a single password that can be shared with whoever is accessing", view
only, on a Vercel project.

```
npm run vercel:build     # .vercel-deploy/.vercel/output: the server, the page, the built data, Atom's catalogue as it stands
npm run vercel:deploy    # sends it to the linked project (production)
```

- **Who gets in:** a work email on the access list and the shared password (PD, 2 Dec 2026: "limit access to only five
  people, including myself"). The list is `access.txt` here, one email per line, PD's file, kept out of git and sent in
  the build (`ACCESS_EMAILS` on the project adds more); the build stops if it is empty. The password is `APP_PASSWORD`
  on the Vercel project, set by PD (never in the code or the build; changing it signs everyone out). The list is
  checked on every request, so taking a line out and deploying shuts that person out. With no password or list, the site
  answers nothing. One function answers every request, so no page, data, picture or 3D part is served before sign-in
  (`src/gate.mjs`, a signed cookie for 7 days, 8 wrong tries in 15 minutes per address at most).
- **View only:** the deployed copy shows each item's A, B or none as it stood when built, with who set it; it takes no
  choices (`SIMPLE_READONLY`). Choices are made here, on this Mac; build and deploy again to carry them up.
- **What goes up, and what never does:** this app's utilisation (projects and quantities), each module's list price and
  material cost by size (`.data/prices.json`, totals only), Atom's `abc.json`, the team's
  choices and the saved laminate lines only (never the rest of Atom's settings), Atom's page style and 3D canvas, the
  pictures and module parts the pages use, three.js. The build lists every file, stops on any file not on its list, and
  stops if the data holds a cost, price or value field, a customer ID, an email or a phone number; then it loads the
  function away from this Mac's folders and asks it for the catalogue and the overview.

## The team's choices

A choice is a row of Atom's working catalogue, a brand and a tier (A, B or none), with the person's name (typed once on the
page, kept in that browser) and the time. The server checks it (a known row, HL or DC, A, B or none, a name of letters,
numbers and spaces) and keeps it in `.data/choices.json`, in the shape Atom keeps its own page's changes
(`rows[key][HL|DC] = { t, by, at }` and a log). Atom's own page keeps its changes in its file; this app reads both and, for
a row and brand, the later choice wins. Undo takes a row back to its pre-work (or PD's confirmed tier). Only this page can
write (same origin, JSON); the server writes no other file. The names are typed, not signed in: fine on this Mac, not
enough once colleagues reach it (see Rules).

Decorative laminates and fronts carry the inputs of their pre-work (`prep` in Atom's `abc.json`), and their lines are
variables in Atom: a person can save other lines on Atom's page (Atom's `settings.json`, `abcLines`). The server tiers those
two categories again at the saved lines with Atom's own `tierPrep` (`src/laminates.mjs`), as Atom's `/api/abc` does, and
says whose lines they are; with none saved, the pre-work in `abc.json` is the starting lines (70% and 90% for HomeLane,
70% and 95% for DesignCafe). When PD confirms either, the confirmed tiers are read the same way, never from the raw `p`.

## To confirm a section

`src/confirmed.mjs` is the one list. Give a section a `confirmed` date and its rule in PD's words; the Catalogue page shows
it as decided from then on (every other section stays a proposal). Ids are the categories of Atom's working catalogue (`lam-decorative`, `fronts`, `lam-carcass`,
`edgebands`, `handles`, `hardware`, `glass`, `cabinets`, `parts`, `prelam-boards`).

## How a module is split, and how it comes apart

One rule, in `src/split.mjs`, for the numbers (`src/build.mjs`, the prices' two sides, the hardware by kind) and the 3D
(`web/split3d.js` loads the same file from `/split.mjs`). PD, 3 Dec 2026, on Atom's fly-by: "if it's a drawer or a
pullout, the flyby actually needs to be the mechanics of a pullout. In the flyby, I want to see the frontage of the facade
separated. If it's a drawer, it needs to be the full unit, and the structure needs to be separated out ... You can't just
have the panel flyby." So:

- **Structure and facade**: the box (sides, top, bottom, back, rails, legs, skirting) with its fronts: shutters, flaps,
  fillers and blind panels with their handles and glass, and every drawer and pull-out whole (its front, its handle and
  its box: a drawer's sides on their runners, back and bottom; a pull-out's frame). A pair is Atom's box signature (`sig`)
  with its set of fronts (`frontSet`); a drawer counts with its front, so the records' drawer count is not used.
- **Internals**: shelves, partitions and vertical panels (`innerSet`), and a drawer or tray with no front of its own on
  the facade (a front Nucleus names Internal, such as an inner drawer behind a wardrobe's shutter).
- **In 3D** (Fly by, Take apart) the structure and its inner set stay where they are; each drawer slides out whole, as far
  as its runners take it; each pull-out slides out whole the same way. Then (PD, 3 Dec 2026: "The doors with shutters:
  why are they moving out and not moving along the hinge? Should it not open along the hinge, ideally?") each hinged
  shutter, with its handle and glass, swings open on its hinge side: the side its hinge cups are drilled on, else the side
  its name says, else the left, which the page then says is assumed. A lift-up ("Lift Up") opens up on its top edge; any
  other flap folds down on its bottom edge. A dual lift-up is a bifold (PD, 3 Dec 2026: "The dual units are bifolds, so we
  should get the bifolds"): its top panel lifts on the cabinet's top edge and its bottom panel, hinged to the top panel's
  lower edge, folds up under it, its lower edge running up the cabinet's face; fillers and blind panels are fixed to the
  box and stay. A front is known by the name its parts carry (`of`); a drawer's box goes with the front it sits behind,
  matched by place. A pull-out whose basket is not among its parts gets a plain frame where the
  basket runs, and the page says so. Atom's canvas does the moving (its `rig()`); `test/apart.test.mjs` runs Atom's own
  canvas against this rule on every fifth module drawn (all 5,021 agree, checked once): the same parts move as one, the
  same hinge sides, the same frames drawn; and on B3DR, B1SPO, B2S1DR, B1S, BBC1S-Left, the lift-up W1TL and the bifold WDL.
- A handleless channel (G, Gola or the mid C) is fixed to the box: it stays with the structure when the drawer or
  pull-out under it slides out. Atom's canvas carried it out with the drawer until 3 Dec 2026, when Atom
  changed its `rig()` to match; the check holds the two together.
- **Prices**: a drawer's box is priced with its front, on the structure and facade side, as Atom's own two sides do
  (`SIDE_FRONT` in its `src/prices.mjs`). A pull-out's basket stays with the accessories on the internals side, as Atom's
  prices keep them in one layer.
- Hardware on the quotes is counted per home, not per module, so it is shown by kind: hinges, lift ups, handleless
  profiles, sliding and rolling systems, locks, drawer systems and channels (each drawer's runners), joinery, brackets,
  legs and skirting with the box and fronts; pull outs, baskets, inserts, corner units, waste bins, shelf and wardrobe
  fittings and mats inside (as Atom's layers keep them: a quote line does not say whether a basket hangs on a front or sits
  behind a shutter). Wall racks, midway rails, lights and unnamed hardware stay on Materials only.

## How a structure's facades are read

`src/facades.mjs`. The structures are Atom's module kit (`kit({ basis: 'pieces' })`): per room set, the boxes whose
cabinets carry 99% of last year's pieces, or that 1% or more of either brand's homes in that room chose. For each, every
live cabinet module in Nucleus with that box signature, both brands, grouped by its set of fronts, with:

- what each front is, from Nucleus's shutter types (drawer, glass, aluminium, jaali, lift up and flap down, sliding, open,
  panel) and how it opens (G-profile, Gola, push to open, else a handle);
- the finishes Nucleus allows on its modules (`cabinetfinishtypes`, enabled front finish types only, never carcass or
  skirting), grouped into families, with the finish series each module allows (`cabinetfinishseriestypes`);
- on glass and aluminium fronts, the glasses (`glassfamilies` by finish type, `glassfinishtypeseries` by series: enabled
  shutter glass), by kind;
- last year's pieces and homes of its modules, and the finishes homes chose on them (carcass laminates left out).

Only names, flags and links are read from the dump, never a rate, cost or margin column.

## What it reads (never writes)

From `Catalogue Consolidation Alterego` (Atom), read-only:
- `src/quotes.mjs`, `src/r2p.mjs`, `src/consumption.mjs`, `src/year.mjs`, `src/kit.mjs`: imported by the build as they are
- `.data/quotes/` (the quote store), `.data/modules-{kitchen,wardrobes,other}.json`, `.data/inputs.json`,
  `.data/consumption.json`, `.data/modules-use/r2p-keys.json`: by the build
- `.data/abc.json` and `.data/abc-choices.json` (the working catalogue and the category team's changes): by the server
- `.data/front.css`, `.data/pictures/`, `web/canvas3d.js`: served as they are for the look, swatches and 3D (the canvas is also read into a throwaway copy by `test/apart.test.mjs`)

And, through Atom's readers or directly:
- `Module Analytics Alterego/.data/deconstruct/<id>.json`: each module's parts and drilling, for the 3D
- `SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite`: listed sizes and shutter names by Atom's readers, and
  shutter types, finish types and series, glasses and their links by `src/facades.mjs` (names and links only), read-only
- `SKU Creator V2/node_modules/three/build/three.module.js`: three.js for the canvas

## Rules

- 127.0.0.1 only. Never deployed, no container, `.data` never in git: it is built from data that carries input costs and
  quote counts, though it shows none.
- No cost, margin, price, order value or rupee in any answer (the tests scan every route).
- Never shows a catalogue section PD has not confirmed as decided: the rest are proposals until the team chooses.
- Writes one file, the team's choices (`.data/choices.json`), and only from its own page.
- Colleagues on the catalogue team can't reach it yet: it binds 127.0.0.1. Opening it to them (and a sign-in in place of
  typed names) is PD's call, as SpaceCraft's deployed build was.
- No em or en dashes in the pages.

## Folder

```
src/build.mjs       the build: each brand's utilisation from Atom's quote store
src/split.mjs       the split and how a module comes apart: keys, labels, hardware kinds, each part's side (also served to the page)
src/facades.mjs     the structures and every facade Nucleus allows on them
src/confirmed.mjs   which catalogue sections PD has confirmed
src/catalogue.mjs   the whole catalogue from Atom's working catalogue, with the tiers in force; the CSV
src/choices.mjs     the team's choices: checked, kept with the name, merged with Atom's page's (the later wins)
src/server.mjs      127.0.0.1:5289; writes only .data/choices.json
web/                index.html, app.js (the pages), split3d.js (the 3D split on Atom's canvas), style.css
test/               the checks (apart.test.mjs: how a module comes apart, against Atom's own canvas)
```
