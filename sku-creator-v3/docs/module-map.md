# Every module, mapped to V3

*SKU Creator V3, PD's prototype. 10 Dec 2026. Every module in the Nucleus dump (HomeLane, with its Luxe and dealer lines, and DesignCafe) mapped to the V3 construct it is built from, or to why it is not. Made by `scripts/module-map.py` from Atom's module files, read-only; the rows are in `.data/module-map.csv` (not in this copy). The public copy leaves out every count of modules, homes and pieces.*

V3 is scoped to the modules 10 or more homes chose last year, which made almost all of each brand's pieces. Every in-scope cabinet is one of a few box constructs with options (base, wall, tall, hung, loft, wardrobe, bed); what is not a cabinet is mostly parts of the run.

## The scope rule

PD, 10 Dec 2026: "Let's not map to these boxes at all. We're keeping them out of the scope, the ones that had less
than 10 homes." A live module chosen by fewer than 10 homes last year is out of scope and is not mapped to any
construct (`MIN_HOMES` in the script).

## Where every module goes

Built in V3 from a box construct; a cabinet whose box Atom could not read (built from its kind); a part of the run (fillers, end panels, skirting, counter tops, loft base panels, chimney panels, open shelves); fronts on a site-built frame; panelling; a special shape; outside V3 (furniture, bought or display); out of scope (fewer than 10 homes last year); not doing (ended or disabled in Nucleus, or a showroom display unit).

## The constructs

Loft box, base box, wall box, wardrobe box, hung box (suspended and floating units), tall box, bed box, and the wall, base and wardrobe corner boxes. The base box carries most of the variety: each variant is a setting of its options (top, back, bottom, legs or skirting, Gola), not a box of its own.

## Coverage

Each loop maps back to the in-scope modules sent to its construct (`docs/units.md`, step 6): every one covered, covered with a difference, or not covered with why.

## Read with care

- A cabinet's box is Atom's reading of the panels Nucleus lists; cabinets with none read are mapped by their kind, to confirm in their loop.
- The calls on non-cabinets are made from each module's name and type; a few may need moving when their loop looks.
- Pieces count quantities on R2P quotes: a skirting run and a cabinet each count by their lines.

## The box a wall, tall or hung unit is on (11 Dec 2026)

Atom calls some wall, tall and hung units in rooms other than the kitchen a "Storage box". The map now names each by its construct (Wall box, Tall box, Hung box, Wall box, corner), so the kitchen loops that build that box map its twins in other rooms too. Atom's own text is kept as `box_atom`.
